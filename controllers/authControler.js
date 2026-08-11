const AppError = require('../utils/appError')
const User = require('./../models/userModel')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const {promisify} = require('util')
const Email = require('./../utils/email')
const { log } = require('console')
const crypto = require('crypto')

sign = (idd) => {
     return jwt.sign({id : idd} , process.env.JWT_SECRET , {
        expiresIn : process.env.JWT_EXPIRES_IN
     })
}

exports.signup = async (req ,  res , next) => {
    
   try {
   req.body.role = "user"
   const newUser = await User.create(req.body)
   
   const token = sign(newUser._id);
   res.cookie("jwt", token, {
      httpOnly: true,
      sameSite: 'none',   
      secure: true,     
      path: '/'
      });
   res.status(201).json( {
      status : "success" ,
      user : newUser
   })
}
   catch(err) {
      next(err)
   }
}


exports.login = async (req , res , next) => {
    try {
        
        const {email , password} = req.body

        if(!email || !password) {
             return next(new AppError("Enter email and password" , 400))
        }
        const user = await User.findOne({email})
        
        if(!user || !(await user.checkPassword(password , user.password))) {
           return next(new AppError("Enter a valid email or password" , 401))
        }
        
        const token = sign(user._id)
        res.cookie("jwt", token, {
            httpOnly: true,
            sameSite: 'none',   
            secure: true,     
            path: '/'
            });
        res.status(200).json({
            status : "success" ,
            user
        })

    }
    catch(err) {
        next(err)
    }

}

exports.logout = async (req , res , next) => {
   try {
     res.cookie('jwt' , "loggedout" , {
      expires : new Date(Date.now() + 10 * 1000) ,
      httpOnly : true ,
      sameSite: 'none',   
      secure: true,     
      path: '/'
     })

     res.status(200).json(
      {
         status : "success"
      }
     )
   }
   catch(err) {
      console.log(err);
      next(err);
      
   }

}

   exports.protect = async (req , res , next) => {
    let token;
      try {

          if(req.headers.authorization) {
          token = req.headers.authorization.split(" ")[1];    
          }
          else if(req.cookies.jwt) {
            token = req.cookies.jwt;
          }      
          else {
              return next(new AppError("Authorization token not found" , 401));
          }
          const decode = await promisify(jwt.verify)(token , process.env.JWT_SECRET)
          const user = await User.findOne({_id : decode.id})
          
          if(!user) {
             return next(new AppError("The user with given token do not exist" , 401))
          }

          if(user.changedPasswordAfter(decode.iat)) {
            return next(new AppError("Token is not valid" , 401))
          }
          req.user = user;
          next();
      }
      catch(err) {
         next(err);
      }

   } 

   exports.restrictTo = (...roles) => {
           return (req , res , next) => {
                
                if(!roles.includes(req.user.role)) {
                   return next(new AppError("You dont have permission to access this route" , 403));
                }
                next();
           }
   }

   exports.forgotPassword = async (req , res , next) => {
      let user;
      try {
         // Get user with posted email
         user = await User.findOne({email : req.body.email});
         if(!user) {
             return next(new AppError("The user doesnt exist" , 404));
         }
          
          
         const resetToken = user.createPasswordResetToken();
         await user.save({validateBeforeSave : false});

        const resetUrl = `${req.protocol}://${req.get('host')}/api/v1/users/resetPassword/${resetToken}`
        const message = `Forgot your password ? Submit a patch request to ${resetUrl} along with password and confirm password. Otherwise ignore this email`
        try {
         let email = new Email(user , resetUrl);
         await email.sendMail("passwordReset" , "Password Reset Request")
      }
      catch(err) {
         return next(new AppError("Not able so send mail" , 500));
      }
        res.status(200).json( {
          status : "success" ,
          message : "Token sent to email"
        }
      )

      }
      catch(err) {
         user.passwordRestToken = undefined
         user.passwordChangedAtExpires = undefined
         user.save({validateBeforeSave : false})
         next(err);
      }

   }

   exports.resetPassword = async (req , res , next) => {
      
      try {
      const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex')

      const user = await User.findOne({passwordResetToken : hashedToken})

      if(!user) {
          return next(new AppError("Token is invalid or has expired" , 400));
      }

      user.password = req.body.password;
      user.confirmPassword = req.body.confirmPassword
      user.passwordResetToken = undefined
      user.passwordChangedAtExpires = undefined
      user.passwordChangedAt = Date.now()
      await user.save();

      const token = sign(user._id);
      res.status(200).json({
         status : "succsess" ,
         token
      })
   }
   catch(err) {
      next(err);
   }

   }

   exports.updateMyPassword = async (req , res , next) => {
      
      try {
       const currentPassword = req.body.currentPassword;
       const {newPassword , confirmNewPassword} = req.body
       const user = req.user;
       console.log(user);
       if(newPassword != confirmNewPassword) {
         return next(new AppError("Password and confirm password didnt match" , 400));
       }
       if(!(await user.checkPassword(currentPassword , user.password))) {
         return next(new AppError("Entered password in wrong") , 400);
       }

       user.password = newPassword
       user.confirmPassword = confirmNewPassword 

       user.save();

       const token = sign(user._id);
       res.cookie('jwt' , token)
       res.status(200).json( {
          status : "success" , 
          token
       })
      }
      catch(err) {
         next(err);
      }
       

   }